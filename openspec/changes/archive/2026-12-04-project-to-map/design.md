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
- 단계 이름을 낱말 규칙으로 분류하는 것. 이름은 계획에 모델이 쓴 것이다. 회사의 일 이름으로 맞추는 것은 지도의 이름 맞추기(`names.js resolveLabels`)가 한다. 이 건만의 낱말 가운데 사람 · 고객 이름은 회사 데이터와 견주고, 제목 · 파일 이름의 낱말 가운데 어느 것이 이름인지는 모델이 읽는다(D5). 코드는 문턱을 적용하고 모양을 견줄 뿐이다.
- 프로젝트마다 마이닝에서 빼기를 고르는 설정. 알려진 빈틈으로 남긴다.
- 「본 것」을 여러 기기에서 맞추기.
- 기록할 때 지도를 다시 셈하기. 숫자는 다음 셈(build)에서 바뀐다.

## Decisions

**D1 프로젝트 하나 = 건 하나, 단계는 그 사람의 에이전트.** 건 id는 `project:<thread id>` 다. 한 턴은 끝낸 단계만 남긴다. 단계는 그 사람의 에이전트(`deepagents`, 「X님의 에이전트」)가 한 것이고, 보낸 쪽과 받는 쪽 모두 그 에이전트다. 모든 사람의 에이전트 id 가 `deepagents` 이므로 표시에 그 사람(`by` — users.id)을 두고, 지도(`build.loadEvents`)는 프로젝트 단계의 수행자를 `deepagents:<사람>` 으로 가른다(`by` 가 없던 행은 프로젝트로). 단계에는 시각이 없으므로 턴의 구간 안에 고르게 놓는다.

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
- 표시에는 id만 둔다: `{type:'origin', origin:'project', thread, msg(답), said(사람의 메시지), kind:'step', step, by(사람)}`.
- 파일은 형식(확장자)만 남긴다: `{type:'file', origin:'project', kind}`(`fileRef`). 형식은 마지막 점 뒤가 영문 · 숫자 1~8자(`/^[a-z0-9]{1,8}$/i`)일 때만이고, 아니면 그 파일은 표시에 남지 않는다(「회의록 12.04 가람컨설팅」의 점 뒤는 이름이다). 파일 이름에는 고객 이름이 들어가곤 한다. 지도는 형식에서 결과물 종류를 읽는다(`build.js kinds`).

요청 줄은 없다. 사람이 한 요청 문장은 프로젝트의 메시지에만 있다. 마이너는 단계 이름만 활동으로 쓴다. `build.js` 는 프로젝트 행도 다른 부탁처럼 받는 쪽을 단계의 사람으로 읽는다(어느 쪽이든 에이전트다).

**D5 이 건만의 낱말: 데이터의 이름과 모델의 읽기, 견주기는 모양으로.** `privateWordsOf` 가 기록 · 보내기 때마다 정한다. 이 건만의 낱말은 세 갈래다.
- 회사 데이터의 이름은 늘 가린다: 회사 사람(`pro_profile.name`, 없으면 주소가 아닌 `users.username`)과 메일 마이닝이 찾은 고객(`pro_mining_cases.customer`). 이름 전체(띄어쓰기를 뺀 꼴)와 그 낱말 하나하나다.
  - 메일이 고객 이름을 대지 않은 건에 우리가 둔 자리 글(「고객」 · 「Customer」)은 이름이 아니다(`isStandIn`). 그렇지 않으면 「고객 문의 처리」 같은 일의 단계가 모두 가려진다. 새 건은 그 칸을 비워 두고(`mail.js` 의 `openCase` — `customer: d.customer || null`), 화면(`MiningView`)이 비었을 때 「고객」을 보여 준다. 이미 쌓인 건의 「고객」은 읽을 때 거른다. 자리 글은 `mining/recorder.js` 의 상수 하나(`CUSTOMER_STAND_IN`)를 `mail.js` 와 함께 쓴다.
- 프로젝트 제목과 그 방 파일 이름(확장자를 뺀 것, 20개까지)의 낱말 가운데 이 건을 가리키는 이름(사람 · 회사 · 고객 · 제품 · 곳)은 모델이 읽는다(`askNames` — fast 모델, temperature 0, 프롬프트는 프로세스 찾기 스킬의 `prompts/private-names.md` 를 `prompt('private-names')` 로 읽는다).
  - 조각은 `{i, text}` 로 주고, 답은 조각마다 `{i, p, name}` 이다. `p` 는 그 조각이 이름이거나 이름을 담을 확률, `name` 은 그 안의 이름을 조사 · 접미사 없이 적은 것이다(「가람컨설팅에서」 → 「가람컨설팅」, 「Acme사」 → 「Acme」).
  - 0.5(`NAME_BAR`) 이상이거나 값을 받지 못한 조각은 이름이다. `name` 은 그 조각 안에(띄어쓰기 · 표시를 뺀 꼴로) 들어 있을 때만 받는다. 이것은 뜻이 아니라 모양의 점검이다. 받은 이름은 그 꼴만 가린다. 이름을 받지 못한 조각은 그 낱말과, 마지막 음절을 뺀 꼴을 가린다(아래).
  - 읽기는 프로젝트마다 한 번이고, 서버 메모리(`readings`)에 기억한다. 새 조각만 더 읽는다. 한 번에 24개씩, 모두 120개까지 읽고, 그 너머의 조각은 이름으로 본다.
  - 기억은 작게 둔다. 키는 조각의 글이 아니라 해시(16자)이고, 값은 0(이름 아님) · 1(이름, 적은 이름 없음) · 모델이 적은 이름(60자까지)뿐이다. 프로젝트마다 300조각, 500 프로젝트까지이고, 가장 오래 안 쓴 것부터 버린다. 가장 많아도 10MB 남짓이다.
  - 읽지 못하면(모델 장애 · 형식이 아닌 답) 제목 · 파일 이름의 낱말을 모두 이름으로 보고, 읽지 못했다고 알린다(`privateWordsOf` → `{terms, read}`). 기록 · 보내기는 그 낱말로 거르지 않고 지금은 하지 않는다(D6 · D9). 실패는 기억하지 않아 다음에 다시 읽는다. 사람 · 고객 이름은 읽기와 상관없이 늘 가린다.
  - 다른 사람의 프로젝트나 회사의 일 이름(`pro_onto_labels`)에 나온다는 까닭으로 낱말을 풀지 않는다. 그 기록에는 다른 건의 이름이 들어 있을 수 있다.
- 프로젝트가 쓴 글 자체(단계 이름 · 요청 · 사람의 말 · 계획한 프로세스의 글)도 같은 읽기로 본다(`namedTexts`). 데이터에도 제목에도 없는 이름이 메시지에만 나오는 경우다. 이름을 담는다고 읽은 글은 통째로 쓰지 않는다. 읽지 못하면 모든 글이 이름을 담은 것으로 본다. 짧은 글(300자까지)을 같은 기억에 둔다.
- 견주기(`privateIn`)는 뜻이 아니라 모양으로 한다. 글은 모두 한 유니코드 꼴(NFC)로 바꿔 견준다. 맥의 파일 이름은 풀어 쓴 꼴(NFD)로 오곤 한다. 읽기의 기억 키도 NFC다.
  - 영문 · 숫자로만 된 이름은 글의 영문 · 숫자 낱말 전체와 같을 때만 담은 것으로 본다(「Kim」 ≠ 「Kimchi」, 「Kim님께」는 담음).
  - 그 밖의 이름은 양쪽에서 띄어쓰기 · 표시를 뺀 꼴로 견준다(「가람 컨설팅에」 ⊃ 「가람컨설팅」).
  - 모델이 이름을 적지 않은 제목 · 파일 이름의 낱말이 세 음절 이상이고 한글로 끝나면, 마지막 음절을 뺀 꼴도 견준다(「가람컨설팅의」 → 「가람컨설팅」). 이름을 적은 낱말은 그 이름으로 견주므로, 「에서」 · 「에게」 · 「으로」 · 「까지」 · 「부터」 · 「과의」 같은 두 음절 조사나 「사」 같은 접미사도 문제가 되지 않는다.
- `scrubSteps` 는 그런 꼴이 든 단계와 모델이 이름을 담는다고 읽은 단계를 통째로 쓰지 않는다(조각을 남기지 않는다). 남은 단계는 제 번호를 지킨다. 그 턴의 파일 형식은 쓰는 마지막 단계에 붙는다.

모델에게도 이른다. 프로젝트의 앞단 계획(`turnPlan.frontMessages`, 프로젝트일 때만)에 한 줄을 둔다: 단계는 회사가 되풀이하는 일의 이름으로 짓고, 고객 · 회사 · 사람 이름, 프로젝트 제목, 날짜 · 금액은 「알아들은 말」에 둔다.

**D6 답마다 한 번, 답의 차례대로.**
- trigger 는 `<답 id>:<번호>`(단계는 1부터)다. 「그래도 새로 하기」로 같은 메시지를 다시 돌린 답은 따로 남는다.
- 한 턴은 그 방의 앞 답(`pro_messages` 에서 계획이 있는 에이전트 메시지) 뒤에서 시작하고 이 답에서 끝난다(`retime`). 턴의 구간이 겹치지 않으므로, 끝 점검이 먼저 끝난 나중 턴이 먼저 쓰여도 앞 턴은 그 앞에 놓인다.
- `writeEvents` 는 건마다의 잠금(`inLock('project-mining:<tenant>:<case>')`)을 쥔 한 트랜잭션에서 세 가지를 한다: 이 답이 이미 쓰였는지 보고, 앞 행에서 대기 시간을 재고, 행마다 savepoint 를 두고 쓴다(`guarded`). 유일 색인이 마지막 방어이고, 23505가 나면 그 행만 되돌리고 멈춘다. 23514면 그 행부터 표시 방식으로 다시 쓴다. 다른 실패는 그 턴의 행을 모두 되돌린다.
- `inLock(key, fn)` 은 서버의 연결 풀이 아니라 자기 연결 몇 개(`LOCK_POOL_MAX`, 기본 4 — 환경 변수 `PRO_LOCK_POOL_MAX`)에서 연결 하나를 얻는다. 그 연결로 begin · `lock_timeout` · `pg_advisory_xact_lock(hashtext(key))` 를 하고, `fn(run)` 의 읽기 · 쓰기를 모두 그 연결(`run`)로 한 뒤 commit 한다. 잠금을 쥔 일이 두 번째 연결을 기다리지 않으므로, 동시에 쓰는 건이 많아도 서버의 연결이 바닥나 서로 기다리지 않는다. 연결이나 잠금을 15초 안에 얻지 못하면 503이다.
- 기록이 실패하면(DB가 잠시 없음 · 503) 60초 뒤 한 번 더 한다(`recordTurnSoon`). 같은 답은 한 번만 쓰이므로 겹치지 않는다.
- 제목 · 파일 이름의 낱말이나 단계 이름을 모델이 읽지 못하면(D5) 그 턴은 쓰지 않고 503으로 끝나, 60초 뒤 다시 한다. 제목 읽기는 단계를 거르기 전에 본다. 제목 낱말을 모두 가린 채 거르면, 단계마다 제목 낱말이 든 턴(「견적 재검토」의 「견적서 재검토」 · 「견적 금액 확인」)은 단계가 남지 않아 다시 하기 없이 끝난다. 일부만 남으면 지나치게 뺀 단계가 쓰이고, 그 답은 이미 쓰인 것이 되어 고칠 길이 없다.

**D7 프로젝트 대화는 주인의 것.**
- 그래프 이력의 까닭은 「프로젝트에서 보냄」이다. 장부 · 고친 기록에는 사람이 적은 말을 이 건만의 낱말이 없을 때만 남기고, 있으면 그 까닭만 남긴다. 프로젝트 제목은 넣지 않는다.
- 일의 근거(`evidence.handoverItem`)는 프로젝트 줄을 출처 「프로젝트」로 따로 센다(프로젝트 수). 주인인지는 `'project:' || pro_threads.id = case_id` 이고 `user_id = 나` 인지로 본다.
- 주인에게는 단계 · 사람과, 그 단계가 답한 요청 문장(`requestOf`)을 보여 준다. 요청 문장은 `projectRequests` 가 표시의 `msg` · `said` 로 프로젝트의 메시지에서 읽는다. 그 메시지가 그 사람의 프로젝트 방 것이고 그 행의 건과 같을 때만이다. 다른 사람에게는 날짜 · 출처만 간다.
- 다음 셋에서는 프로젝트 행을 뺀다.
  - 메일의 일 이름을 먼저 맞추는 채팅 인계 기록(`history.js`).
  - 건 이어 묶기의 목록(`streams.caseCatalog`). 프로젝트는 그 자체로 한 건이다.
  - 메일 마이닝의 추천(`mining/service.js`): 패턴의 메일 건 비율, 끝났는지 기다리기, 마이너에 그려 달라고 주는 건(`/discover`)은 메일 건만이다. 마이너의 패턴과 저장한 추천의 `case_ids` 는 마이너가 준 그대로 둔다(설계 노트의 위임 판단).
- 지도의 「프로젝트 N건」은 덩어리로 바뀐 건도 그 프로젝트(`e.thread || e.case`)로 센다.

**D8 「새로 발견」은 그래프의 유효 시각으로.** 지금 제안이고 14일 전 유효 시각에는 제안이 아니던 프로세스에 `fresh` 를 붙인다(`fresh.markFresh`, 루틴 제외). 셈과 `createSaid` 가 노드에 찍는 유효 시각을 그대로 쓰므로 새로 저장할 것이 없다. 열어 봤는지는 그 사람의 기기에 둔다(`localStorage` `onto.seen.<user id>`, 300개). 지도는 계정을 안 뒤에 목록을 읽는다(`readSeenOf`). 그 전에 연 것은 계정을 알게 되면 그 목록에 쓴다.

**D9 말로 보내기는 제안 넣기.**
- 라우터 도구 `send_to_process_map` 은 프로젝트 대화에서만 준다(`routerToolOffered`, `routeTurn` 의 `inProject`). 메인 대화의 「지도에 넣어」는 지금처럼 `process` 의 create · edit_map 이다. 직접 적은 말인지는 `guardrailChat.ownWords` 로 본다.
- 모델에게 프로젝트 제목을 주지 않는다. 재료(`projectTurns` · `latestTurns` · `materialOf`)는 그 방의 메시지를 다시 읽은 「요청 n · 끝낸 단계」다. 이름은 「이 프로젝트」이고, 가장 최근 60줄(`MATERIAL_LINES`)이다. 그 60줄에 드는 턴(가장 오래된 턴은 최근 단계만)만 골라 읽고 재료로 쓴다. 그래야 이름 읽기의 한도(120조각) 안에 들고, 읽지 못해 이름으로 빠지는 최근 단계가 없다.
  - 이 건만의 낱말(D5)이 든 단계는 뺀다. 그런 낱말이 든 요청(앞단 계획이 알아들은 말, 없으면 사람의 말)은 문장 없이 「요청 n」만 둔다(`cleanOf`). 앞단 계획은 이름을 알아들은 말에 두라고 이르므로, 거기에 이름이 들어가곤 한다.
  - 사람의 말도 그런 낱말이 없을 때만 모델 · 장부 · 고친 기록에 간다. 있으면 모델에는 우리 문구(「이 프로젝트 내용을 프로세스 지도로 보내기」)가 간다. 거기에 이름 · 설명 · 단계를 회사의 일 이름처럼 쓰라는 한 줄을 붙인다(`wordsOf`).
- 보낼 수 있는지(D11의 문과 하루 한도)는 모델보다 먼저 묻는다(`editmap.proposeCheck`). 거절이면 모델을 부르지 않는다. `proposeNew` 가 잠금 안에서 다시 묻는다.
- 계획 모델에 가기 전에, 재료의 단계 · 요청과 사람의 말을 이름 읽기(D5의 `namedTexts`)로 본다.
  - 이름을 담는다고 읽은 단계는 빼고, 요청은 「요청 n」만 두고, 사람의 말은 우리 문구로 바꾼다. 읽기에서 나온 이름(`name`)은 이 건만의 낱말에 더해 계획의 점검에도 쓴다.
  - 읽지 못하면 보내지 않는다(카드 failed — 「확인하지 못해」). 제목 · 파일 이름의 낱말을 읽지 못한 때도 같다 — 그때는 「보낼 만한 일이 없어요」라고 하지 않는다. 남은 단계가 없어도 보내지 않는다.
- 계획은 기존 말로 그리기의 것(`planEdit`, 프롬프트 `edit-map`, 재료 kind `project`)이다. 새 프로세스의 이름 · 설명 · 시작 · 단계 · 역할, 그리고 조건의 글(`ways[].when.text` — 지도의 조건과 고친 기록에 남는다)에 그 낱말이 있으면(`planLeaks`, 글마다 따로 견줌) 지도에 넣지 않고, 카드에 그 낱말(가장 긴 꼴, 셋까지)을 보여 준다.
- 그 낱말이 없으면 같은 글(`planTexts`)을 이름 읽기로 한 번 더 본다. 이름을 담는다고 읽은 글이 있거나 읽지 못하면 지도에 넣지 않는다.
- 장부 · 고친 기록에 남는 사람의 말도, 깨끗하다고 읽힌 때만 그 말이고 아니면 비운다.
- `proposeNew` 는 같은 `planOps` 로 다시 점검하고 같은 `createSaid` 로 만든다. 키는 `said:project-<sha1(tenant|thread)>` 로 고정해, 프로젝트 하나에 프로세스 하나다. 띠는 `project`(「프로젝트에서」)다.
- 같은 방에서 잇달아 보내면, 앞의 것이 끝날 때까지 다음 것은 한 줄 안내로 끝난다.

**D10 채택 전에는 움직이지 않는다.** `events.inertProcess` 는 띠가 `project` 이고 단계가 제안인 것이다.
- 짝짓기 후보 `candidatesOf`(메일 · 대화 · 파일의 `routeEvent`, `mailFlow`)와 타이머 제안 카드(`timers.fireTimer`)가 그것을 건너뛴다.
- `run.startCase` 는 어디서 부르든 그것과 관찰 단계의 프로세스를 409로 거절한다(`events.notStartable`). 카드의 「진행」도, 경로를 바로 불러도 마찬가지다.
- 채팅의 「보기」 · 「목록」은 `events.listableOf` 를 쓴다. 보낸 제안도 지도에 있는 프로세스이기 때문이다. 채팅에서 그것을 시작하려 하면 까닭 한 줄과 「지도에서 보기」가 나온다. `candidatesOf` 는 `listableOf` 에서 움직이지 않는 것을 뺀 것이다.
- 관리자가 채택하면(`POST /ontology/processes/status`) 후보가 된다. 채택한 뒤 다시 제안으로 내리면 다시 움직이지 않는다.
- 메일이 저절로 시작할 때(`mailFlow.routeMailCards`) 지도를 읽은 뒤 시작할 수 없게 된 프로세스(409)는 건너뛰고 나머지는 시작한다. 다른 실패는 그대로 올린다.

**D11 제안 넣기의 문(`proposeGate`)과 한도.**
- 그 키의 프로세스가 관리자가 내린(`gone`) 것이면 409다(관리자에게 물어보라).
- 채택 · 관찰 단계면 409다(지도에서 말로 고치라).
- 프로젝트에서 보내기는 한 사람이 24시간에 `PROJECT_SENDS_PER_DAY`(5)번까지다. 다시 보내기도 센다. 넘으면 429다.
- 수는 이미 쓰는 장부(`pro_policy_decisions` — `ontology.edit`, `facts.from='project'`, `op new_process`)로 센다(`sentToday`).
- `proposeNew` 는 사람마다의 잠금(`inLock('project-send:<tenant>:<user>')`)을 쥔 한 트랜잭션에서 세고(`sentToday(me, run)`), 그래프 시각을 읽고(`graphNow(run)`), 넣고, 고친 기록 · 장부에 남긴다(`insertCorrection(…, run)` · `ledger(…, run)`). 이때 장부는 실패를 숨기지 않는다. 장부에 남지 못하면 트랜잭션째 되돌리고 보내기가 실패한다. 그래서 두 프로젝트에서 동시에 보내도 함께 한도를 넘지 못하고, 장부에 빠진 보내기가 한도를 비켜 가지 못한다.
- 그래프(`createSaid`)는 트랜잭션 밖이라 되돌릴 수 없으므로 맨 나중에 쓴다. 고친 기록 · 장부가 실패하면 그래프에는 아무것도 생기지 않는다. 다시 보낼 때 없어지는 단계 목록(`retired`)은 그래프를 쓴 뒤에야 알므로, 같은 트랜잭션에서 그 장부 줄에 더한다. 그 줄은 `ledger` 가 돌려준 id(기본 키)로 찾는다. `facts->>'batch'` 로 찾으면 `(tenant_id, created_at)` 색인만 쓸 수 있어, 잠금 안에서 그 회사의 장부를 훑는 동안 그 사람의 다른 보내기가 기다린다.
- 그래프 시각(`graphNow`)은 `clock_timestamp()` 로 읽는다. `now()` 는 트랜잭션이 시작한 시각이라, 잠금을 기다린 동안 앞의 보내기가 쓴 시각보다 이를 수 있다.
- 잠금을 15초 안에 얻지 못하면 503이다.
- 문구는 모두 `L()` 로 영어도 낸다.

**D12 카드는 실제로 나오는 곳을 말한다.** 넣은 직후 `fresh.freshKey` 로 「새로 발견」에 나오는지 보고 카드에 `fresh` 를 둔다. 화면은 `fresh` 이고 이 기기에서 아직 열지 않았을 때만 「새로 발견에서 보기」라고 하고, 아니면 「지도에서 보기」라고 한다.

## 고르지 않은 안

- **SQL 078로 CHECK에 `project` 를 더한다.** 함께 쓰는 표의 조건을 Lite가 바꾸게 되고, 마이너가 모르는 출처가 생긴다. 078이 들어오면 코드가 그것을 읽어 그대로 쓴다(D3).
- **요청 줄을 `chat_handover` · `is_explicit true` 로 쓴다.** 첫 구현이 그랬다. 마이너는 그 출처의 activity_label 을 사람이 적은 다음 단계로 믿어, 문장을 활동 이름으로 썼다(첫 검토).
- **요청 줄을 남기되, 문장은 `instruction` 에 두고 라벨은 비운다.** 첫 검토 뒤의 안이다. 마이너는 피하지만, 문장이 회사 사람 누구나 읽는 표에 남고 그 표를 읽는 기록으로 퍼진다(두 번째 검토). 주인의 근거는 표시의 id로 프로젝트의 메시지에서 읽으면 된다(D7).
- **단계 이름을 모델에게만 맡긴다.** 프롬프트 한 줄은 지키지 않을 수 있다. 회사 데이터에 있는 이름은 데이터로 견주어 가린다(D5).
- **이 건만의 낱말을 「…」 같은 표시로 바꾼다.** 표시가 지도의 일 이름에 남아, 같은 일이 건마다 다른 이름이 된다.
- **이 건만의 낱말이 든 말만 빼고 단계의 나머지를 남긴다.** 두 번째 검토 뒤의 안이다(「가람컨설팅에 계약서 발송」 → 「계약서 발송」). 띄어 쓰거나 조사가 붙은 이름은 조각이 남을 수 있다. 단계를 통째로 빼면 그럴 일이 없다(확인 검토).
- **회사의 일 이름(`pro_onto_labels`)에 있는 낱말은 이 건의 이름이 아닌 것으로 본다.** 두 번째 검토 뒤의 안이다. 그 테이블에는 다른 사람 프로젝트의 단계도 들어가므로, 거기 있다는 것이 이름이 아니라는 뜻은 아니다. 일 이름이 아직 없는 회사에서는 「견적」 같은 일의 낱말까지 모두 가려졌다(확인 검토). 어느 낱말이 이름인지는 모델이 읽는다(D5).
- **제목의 낱말을 모델 없이 모두 가린다.** 「견적 대응」 같은 일의 제목에서는 단계가 모두 빠진다. 모델이 읽지 못할 때만 이렇게 한다.
- **잠금을 서버의 연결 풀에서 잡는다.** 두 번째 검토 뒤의 안이다. 잠금을 쥔 일이 같은 풀에서 두 번째 연결을 기다리게 되어, 동시에 쓰는 건이 많으면 풀이 바닥난다(확인 검토). 잠금은 자기 연결에서 잡고, 잠금 안의 일은 그 연결로 한다.
- **보낼 수 있는지를 잠금 안에서만 묻는다.** 거절될 보내기에도 모델을 부르게 된다. 먼저 묻고, 잠금 안에서 다시 묻는다.
- **보낸 제안도 바로 짝짓기 후보로 둔다.** 말로 그린 관리자의 제안과 같게 하는 안이다. 그러면 한 사람의 프로젝트 흐름이 관리자가 보기 전에 동료의 시작 카드가 된다(첫 검토).
- **보낸 수를 새 테이블로 센다.** 장부에 이미 같은 줄이 있어서 새 SQL이 필요 없다. 동시에 보내는 경우는 사람마다의 DB 잠금으로 막는다.
- **잠금을 서버 메모리에 둔다.** 서버가 여럿이면 지켜지지 않는다. DB의 트랜잭션 잠금은 어느 서버에서나 같고, 트랜잭션이 끝나면 저절로 풀린다.
- **「본 것」을 서버 테이블에 둔다.** 그러면 기기마다 한 번씩 더 보이는 일은 없지만, 테이블 · SQL · API가 필요하다. 표시는 14일만 보이고, 지도의 다른 화면 상태도 기기에 둔다.
- **trigger 를 사람의 메시지로 한다.** 첫 구현이 그랬다. 「그래도 새로 하기」의 새 답이 앞 답과 같은 trigger 가 되어 남지 않았다.
- **단계 이름을 낱말로 분류한다.** 지시대로 쓰지 않았다(사람 말의 뜻은 모델 판단).
- **조사는 마지막 음절을 빼는 것으로만 다룬다.** 확인 검토 뒤의 안이다. 「에서」 · 「에게」 · 「으로」 · 「까지」 · 「부터」 · 「과의」 같은 두 음절 조사와 「Acme사」 같은 접미사는 남은 꼴이 이름보다 길어 단계에서 이름을 찾지 못했다(다시 확인한 검토). 이름은 모델이 낱말 안에서 짚고, 그 이름이 낱말 안에 있는지는 모양으로 점검한다. 마지막 음절을 빼는 꼴은 모델이 이름을 적지 않았을 때만 쓴다.
- **이름 읽기의 프롬프트를 코드의 상수로 둔다.** 확인 검토 뒤의 안이다. 이 저장소는 프롬프트를 스킬 폴더의 파일로 두고 `prompt('…')` 로 읽는다. 그래야 코드를 바꾸지 않고 고칠 수 있다(다시 확인한 검토).
- **읽기의 답을 낱말을 키로 받는다.** 확인 검토 뒤의 안이다(`{낱말: p}`). 모델이 키를 다르게 적거나(대소문자 · 띄어쓰기 · 유니코드 꼴) 긴 글을 키로 쓰기 어렵다. 조각에 번호를 주고 번호로 받는다.
- **단계 이름을 읽지 못하면 단계를 모두 버리고 그 턴을 남긴다.** 안전하지만, 그 답이 쓰인 것이 되어 다시 남길 길이 없다. 쓰지 않고 60초 뒤 다시 한다(D6).
- **제목 · 파일 이름을 읽지 못하면 그 낱말을 모두 가리고 이어 간다.** 다시 확인한 검토 뒤의 모습이었다. 단계마다 제목 낱말이 있으면 단계 읽기 전에 0으로 끝나 다시 하기가 없었고, 일부만 남으면 지나치게 뺀 단계가 쓰여 고칠 수 없었다. 보내기는 「보낼 만한 일이 없어요」라고 잘못 말했다(마지막 확인). 읽지 못했다고 알리고, 기록은 503, 보내기는 「확인하지 못해」로 끝낸다.
- **보내기에서 프로젝트의 모든 글을 오래된 것부터 읽는다.** 120조각을 넘는 프로젝트에서는 최근 단계가 읽히지 않아 이름으로 빠지고, 재료에는 오래된 일만 남았다(마지막 확인). 재료에 들 최근 60줄만 읽는다.
- **장부 줄을 `facts->>'batch'` 로 찾아 고친다.** 그 조건은 색인을 쓰지 못해 잠금 안에서 회사의 장부를 훑는다(마지막 확인). `ledger` 가 돌려준 id 로 고친다.
- **읽기의 기억을 글 그대로 둔다.** 300자 글을 키로 2,000 프로젝트 × 500조각이면 수백 MB가 될 수 있다(마지막 확인). 해시 키와 0 · 1 · 이름만 두고 한도를 낮췄다.
- **메일 마이닝의 자리 글 「고객」을 이름으로 둔다.** 확인 검토 뒤의 모습이었다. 메일이 고객 이름을 대지 않은 건이 하나만 있어도 「고객」이 든 단계가 모두 빠졌다(다시 확인한 검토). 자리 글은 이름이 아니고, 새 건은 그 칸을 비운다(D5).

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
    +recordTurnSoon(args, retryMs, tries) once more after 60s
    +turnEvents(said, answer, files) steps
    +fileRef(f) kind or null
    +requestOf(said, answer) sentence
    +privateWordsOf(thread, title, files) terms and read
    +isStandIn(customer) bool
    +askNames(title, files, items) p and name per item
    +namesAmong(thread, title, files, words) names and read
    +namedTexts(ctx, texts) holds, names, read
    +NAME_BAR = 0.5
    +privateTerms(names, judged) terms
    +privateIn(text, terms) terms, NFC
    +cleanOf(text, terms) text or empty
    +scrubSteps(events, terms, holds) whole steps only
    +retime(events, after) events
    +rowOf(ev, ctx) row
    +triggerOf(ev) answerId_n
    +inLock(key, fn) fn gets run
    -guarded(run, sql) savepoint
    +writeEvents(threadId, events, who) int
    +agentOf(user) agent and by
    +isProjectRow(r) bool
    +PROJECT_ROW_SQL(h) sql
    +projectTurns(rows, terms) turns
    +latestTurns(turns, max) the turns of the latest 60 lines
    +materialOf(turns, max) material
    +planTexts(args) texts
    +planLeaks(args, terms) terms
    +sendByWords(user, threadId, said, own) card
    +ROUTER_TOOL send_to_process_map
    -sending Set
    -readings Map, hash keys, 300 x 500
  }
  class lockPool["잠금 연결 (pg.Pool)"] {
    <<pool>>
    +max LOCK_POOL_MAX 4
    +connect wait 15s then 503
    +not the server pool
  }
  class fastModel["fast 모델 (lib/llm.js chatJson)"] {
    <<external>>
    +names reading JSON i p name
  }
  class namesPrompt["skills/process-discovery/prompts/private-names.md"] {
    <<prompt>>
    +items i and text
    +answer names i p name
  }
  class discovery["lib/ontology/discovery.js"] {
    <<module>>
    +prompt(name) skill prompt file
  }
  class clock["lib/ontology/clock.js"] {
    <<module>>
    +graphNow(read) clock_timestamp
  }
  class mail["lib/mail.js"] {
    <<module>>
    -openCase customer or null
  }
  class MiningView["MiningView.vue"] {
    <<vue>>
    -customer or 고객 when empty
  }
  class editmap["lib/ontology/editmap.js"] {
    <<module>>
    +planEdit(user, words, materials) plan
    +proposeCheck(me, key, from) before the model
    +proposeNew(me, ops, words, key, band, reason, from) rows then graph
    +proposeGate(was, from, sent)
    +sentToday(me, read) int
    +PROJECT_SENDS_PER_DAY = 5
    -createSaid(me, args, key, band)
  }
  class review["lib/ontology/review.js"] {
    <<module>>
    +ledger(me, kind, subject, facts, run) id
  }
  class refine["lib/ontology/refine.js"] {
    <<module>>
    +insertCorrection(me, key, row, run)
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
  class mailFlow["lib/mailFlow.js"] {
    <<module>>
    +routeMailCards(userId, mail, cards) passes over 409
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
    -doer deepagents by person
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
    -mail cases only, ratio wait and discover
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
    +artifact_refs origin ids, by, file kind
    +trigger_message_uuid answerId_n
    +occurred_at
  }
  class pro_messages {
    <<table>>
    +id
    +thread_id
    +role user or agent
    +kind text doc file
    +content text, plan, file name
    +created_at
  }
  class pro_threads {
    <<table>>
    +id
    +user_id
    +kind project
    +title
  }
  class pro_mining_cases {
    <<table>>
    +customer name or null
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
  class pro_corrections {
    <<table>>
    +op new_process
    +why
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

  note for pro_messages "요청 문장 · 제목 · 파일 이름은 주인의 프로젝트 방에만"
  note for handover_events "회사 공용: 이름이 없는 단계 이름 · id · 파일 형식만"

  agent --> projectMining : shouldRecord, recordTurnSoon, sendByWords
  agent ..> projectMining : ROUTER_TOOL only when inProject
  agent --> turnPlan : project front plan
  agent --> events : listableOf, notStartable
  projectMining --> pro_messages : said, answer, previous answer, file names, project turns
  projectMining --> pro_threads : title
  projectMining --> fastModel : askNames, once per item per project, kept
  projectMining --> discovery : prompt private-names
  discovery --> namesPrompt : reads
  projectMining --> pro_mining_cases : customers, not the stand-in
  mail --> pro_mining_cases : openCase, null when the mail named none
  MiningView ..> pro_mining_cases : shows 고객 when empty
  projectMining --> users : people
  projectMining --> pro_profile : people
  projectMining --> lockPool : inLock, one transaction
  projectMining --> handover_events : writeEvents in the case lock, savepoint per row
  projectMining --> editmap : proposeCheck, planEdit, proposeNew
  projectMining --> freshServer : freshKey
  editmap ..> projectMining : inLock per person, run
  editmap --> pro_policy_decisions : sentToday
  editmap --> review : ledger with run
  editmap --> refine : insertCorrection with run
  review --> pro_policy_decisions : insert
  refine --> pro_corrections : insert
  editmap --> Process : createSaid suggested, band project, last
  editmap --> clock : graphNow in the lock
  events ..> Process : candidatesOf skips inertProcess
  run --> events : notStartable 409
  mailFlow --> run : startCase, 409 passed over
  timers ..> Process : no start card when inert
  build --> handover_events : loadEvents, isProjectRow, by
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
2. 말로 보낸 프로세스가 관리자의 채택까지 움직이지 않는 길(모델보다 먼저 묻는 409 · 429, 낱말 거절, 잠금의 트랜잭션 포함).
3. 주인만 요청 문장을 보는 근거.

```mermaid
sequenceDiagram
  autonumber
  actor P as 한서윤(프로젝트 주인)
  participant A as agent.js
  participant PM as projectMining.js
  participant D as 회사 데이터(사람 · 고객)
  participant M as fast 모델
  participant MS as pro_messages(주인의 방)
  participant LK as 잠금 연결(한 트랜잭션)
  participant HE as handover_events(회사 공용)
  participant MI as process-miner
  participant B as build.js(지도 셈)
  participant G as 회사 그래프
  participant MV as ProcessMapView
  participant E as editmap.js
  participant L as 장부 · 고친 기록
  participant EV as evidence.js
  actor AD as 관리자

  rect rgb(238, 245, 255)
  Note over P,MV: 1 프로젝트에서 한 일 → 이름 없는 단계 이름만 → 「새로 발견」
  P->>A: 프로젝트 방에서 요청(문장은 pro_messages 에만 남음)
  A->>A: 앞단 계획(turnPlan — 단계는 회사의 일 이름, 이름은 알아들은 말에) · 답 · settlePlan
  A->>PM: shouldRecord(kind, msg, tc, …)
  alt 프로젝트 아님 · 루틴 · composed · handback · 습관 · 멈춤 · 조용한 턴 · 스킬
    PM-->>A: false — 남기지 않음
  else 사람이 직접 한 요청
    A->>PM: recordTurnSoon(settled) — 답은 기다리지 않음
    PM->>MS: 사람의 메시지 · 이 답(계획) · 그 방의 파일 이름
    PM->>PM: turnEvents — 일한 턴의 끝낸 단계만, 파일은 형식(점 뒤 영문 · 숫자 1~8자)만
    PM->>D: privateWordsOf — 사람 · 고객 이름(늘 가림, 자리 글 「고객」은 뺌)
    PM->>M: askNames(제목 · 파일 이름의 낱말, NFC) — 프로젝트마다 한 번, 새 낱말만
    alt 읽음
      M-->>PM: 조각마다 p · name — 0.5 이상이거나 빠진 낱말은 이름, name 은 낱말 안에 있을 때만(기억함)
    else 읽지 못함(장애 · 형식 아님)
      M-->>PM: 실패 — read false(기억하지 않음)
      PM->>PM: 단계를 거르기 전에 쓰지 않고 503(60초 뒤 다시)
    end
    PM->>PM: scrubSteps — privateIn(띄어쓰기 뺀 꼴 · 이름 없으면 마지막 음절 뺀 꼴 · 영문은 낱말 전체), 든 단계는 통째로 버림
    PM->>M: namedTexts(남은 단계 이름) — 같은 읽기, 짧은 글, 기억함
    alt 읽음
      M-->>PM: 이름을 담는다고 읽은 단계 → scrubSteps 로 통째로 버림
    else 읽지 못함
      M-->>PM: 실패 — 쓰지 않고 503(60초 뒤 다시)
    end
    PM->>MS: 그 방의 앞 답 시각
    PM->>PM: retime — 앞 답 뒤에서 이 답까지
    PM->>LK: inLock(project-mining 건) — 자기 연결 · begin · pg_advisory_xact_lock
    LK->>HE: 이 답의 trigger(answerId:n)가 있나 · 앞 행
    LK->>HE: 행마다 savepoint · INSERT 단계 줄(세 라벨 = 단계 이름, 표시는 id · by)
    LK-->>PM: commit(다른 실패면 그 턴의 행을 모두 되돌림)
    opt 실패(DB · 503)
      PM->>PM: 60초 뒤 한 번 더(같은 답은 한 번만 쓰임)
    end
  end
  MI->>HE: pick_label — agent_delegation 은 norm · next(단계 이름)
  B->>HE: loadEvents — 출처 project, 수행자는 deepagents:사람
  B->>G: 같은 흐름의 건이 둘 이상이면 제안 프로세스
  MV->>G: 지도 · markFresh(지금 제안, 14일 전엔 아님)
  MV-->>P: 칩 「새로 발견」 · 머리 「새로 발견 N」(이 기기에서 안 연 것)
  end

  rect rgb(255, 246, 234)
  Note over P,AD: 2 말로 지도에 보내기 → 제안(움직이지 않음) → 관리자 채택
  P->>A: 「이 프로젝트 내용을 프로세스 지도로 보내」
  Note over A: send_to_process_map 은 프로젝트 대화에서만(routerToolOffered)
  A->>PM: sendByWords(own = 직접 적은 말)
  PM->>D: privateWordsOf(제목) — 이름 · 모델의 읽기(기억한 것), read
  PM->>MS: 그 방의 메시지
  PM->>PM: projectTurns · latestTurns — 최근 60줄에 드는 턴만, 이름이 든 단계는 빼고, 든 요청은 「요청 n」만, 이름은 「이 프로젝트」
  PM->>PM: cleanOf(사람의 말) — 이름이 들면 우리 문구
  alt 같은 방에서 보내는 중
    PM-->>P: 「보내는 중이에요」 한 줄
  else 처음 보냄
    PM->>E: proposeCheck(key, from project) — 모델보다 먼저
    E->>G: 그 키의 Process → was
    E->>L: sentToday — 24시간 안에 보낸 수(다시 보내기 포함)
    alt gone · adopted · paused · 하루 5번
      E-->>PM: 409 · 429 — 모델을 부르지 않음
      PM-->>P: 카드 failed(까닭)
    else 보낼 수 있음
      PM->>M: namedTexts(사람의 말 · 최근 60줄의 요청 · 단계) — 같은 읽기
      alt 제목을 읽지 못했음(read false) · 이 읽기도 못함
        PM-->>P: 카드 failed 「확인하지 못해」 — 모델에 보내지 않음
      else 읽음
        PM->>PM: 이름을 담은 단계는 빼고 · 요청은 「요청 n」 · 말은 우리 문구, 찾은 이름은 낱말에 더함
        PM->>E: planEdit(깨끗한 말 + 규칙 한 줄, 재료 kind project) — 제목은 주지 않음
        E-->>PM: ops — new_process, 이름은 모델이 지음
        PM->>PM: planLeaks(이름 · 설명 · 시작 · 단계 · 역할 · 조건의 글, 글마다)
        PM->>M: 낱말이 없으면 namedTexts(planTexts — 같은 글)
        alt 이 건만의 낱말이 있음 · 이름을 담는다고 읽음 · 읽지 못함
          PM-->>P: 카드 failed — 지도에 넣지 않음(낱말이면 가장 긴 꼴을 보여 줌)
        else 이름 없음
          PM->>E: proposeNew(band project, from project, 말은 깨끗할 때만)
          E->>LK: inLock(project-send 그 사람) — 자기 연결의 한 트랜잭션, 15초 넘으면 503
          LK->>G: 그 키의 Process → was
          LK->>L: sentToday(run) · proposeGate — 다시 점검(409 · 429)
          LK->>LK: graphNow(run) — clock_timestamp
          LK->>L: insertCorrection(run) · ledger(run) — 실패하면 트랜잭션째 되돌림, 그래프는 그대로
          LK->>G: createSaid — status suggested · band project(맨 나중, 트랜잭션 밖)
          LK->>L: 다시 보내기면 없어진 단계(retired)를 그 장부 줄에(run, ledger 가 돌려준 id 로)
          LK-->>E: commit — 잠금이 풀림
          E-->>PM: applied
          PM->>G: freshKey — 14일 전에도 제안이었나
          PM-->>P: 카드 applied(「새로 발견에서 보기」 또는 「지도에서 보기」) 또는 failed(까닭)
        end
      end
    end
  end
  Note over G: inertProcess — candidatesOf · fireTimer 가 건너뜀, startCase 는 409(메일 자동 시작은 건너뜀), 채팅 보기 · 목록에는 나옴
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

배포 변화는 작다. 새 서비스 · 파드 · SQL 이 없고, 기록 · 보내기 · 근거는 지금의 Lite 서버(BFF) 안에서 돈다. 환경 변수는 선택 하나(`PRO_LOCK_POOL_MAX`, 기본 4)뿐이다. 잠금은 이미 쓰는 Postgres의 트랜잭션 잠금이다. 다만 서버 하나가 잠금용 연결을 최대 4개 더 쓴다(10초 쉬면 닫힘). fast 모델은 이름 읽기에 더 부른다. 제목 · 파일 이름의 낱말은 프로젝트마다 한 번(새 파일 낱말이 생기면 그것만)이고, 기록하는 턴마다 그 턴의 단계 이름을 한 번(이미 읽은 글은 기억), 말로 보내기마다 재료와 계획의 글을 한 번씩 읽는다. 프롬프트는 스킬 폴더의 파일(`skills/process-discovery/prompts/private-names.md`)이라 이미지에 함께 들어간다. 「본 것」은 브라우저의 `localStorage` 에 있다. 회사 그래프 · `handover_events` · `pro_messages` · `pro_policy_decisions` 는 이미 쓰는 저장소이고, Process GPT 마이너도 그대로다.

## 여러 사용자 · 여러 대일 때

- 상태는 모두 공유 저장소에 있다. 행은 `handover_events`, 보낸 수는 장부(`pro_policy_decisions`), 프로세스는 회사 그래프에 있다. 어느 서버가 턴을 맡아도 같은 결과다.
- 한 건에 쓰는 것은 건마다의 DB 잠금(`project-mining:<tenant>:<case>`) 안에서 한 번에 하나다.
  - 같은 답을 두 서버가 동시에 남기면, 뒤의 것은 이미 쓴 것을 보고 아무것도 하지 않는다. 유일 색인(`uq_handover_events_agent_delegation`)이 마지막 방어다.
  - 차례는 답의 시각으로 정해지므로, 어느 턴이 먼저 쓰이든 같다.
- 하루 한도는 사람마다의 DB 잠금(`project-send:<tenant>:<user>`) 안에서 세고 넣는다. 한 사람이 여러 프로젝트 · 여러 서버에서 동시에 보내도 함께 넘지 못한다.
- 잠금은 트랜잭션 잠금이라 서버가 죽어도 연결이 끊기면 풀린다. 연결이나 잠금을 15초 안에 못 얻으면 기록은 60초 뒤 한 번 더 하고, 보내기는 카드에 다시 해 달라고 한다(503).
- 잠금은 서버의 연결 풀과 다른 연결(서버마다 최대 4개)에서 잡고, 잠금 안의 일은 그 연결로만 한다. 그래서 잠금을 쥔 일이 서버 풀의 연결을 기다리며 서로 막히지 않는다. 서버가 n대이면 DB 연결을 최대 4n개 더 쓴다. 동시에 쓰는 건이 그보다 많으면 연결을 기다린다.
- 이름 읽기(`readings`)는 서버 메모리에 있다. 서버가 여럿이면 서버마다 한 번씩 읽고, 문턱 근처의 낱말은 서버에 따라 다르게 가려질 수 있다. 서버가 다시 뜨면 다시 읽는다. 서버마다 많아도 10MB 남짓이다(해시 키 · 0 · 1 · 이름, 300조각 × 500 프로젝트).
- 잇달아 보내기를 막는 표시(`sending`)는 서버 프로세스의 메모리에 있다. 서버가 여럿이면 같은 프로젝트에서 두 곳이 동시에 계획까지 갈 수 있다. 그래도 키가 프로젝트마다 하나라 프로세스는 하나이고, 둘 다 한도에 센다.
- 「본 것」은 기기마다 따로다. 여러 기기를 쓰는 사람에게는 기기마다 한 번씩 「새로 발견」이 보인다.
- 기록은 답을 기다리지 않고 뒤에서 돈다(`recordTurnSoon`). 기록 한 번에 회사 데이터를 세 번 읽는다(사람 · 고객 · 그 방의 파일 이름). 모델 호출은 이름 읽기(제목 · 파일 이름은 프로젝트마다 한 번, 단계 이름은 턴마다 한 번 — 이미 읽은 글은 기억)와, 말로 보내기의 읽기 두 번 · 계획 한 번이다. 보내기의 모델은 사람이 직접 말하고 보낼 수 있을 때만 부른다.

## Risks / Trade-offs

- 모델이 지은 단계 이름은 지도의 일 이름으로 모두에게 보인다(메일에서 찾은 일과 같다). 이 건만의 낱말은 회사 데이터의 이름(사람 · 메일 마이닝의 고객)과, 제목 · 파일 이름에서 모델이 이름으로 읽은 낱말로 가린다. 요청 · 단계에만 나오고 데이터에도 제목에도 없는 고객 이름이나 줄임말은 단계 이름 · 요청 · 계획의 글을 같은 모델이 읽어 가린다. 그 읽기가 놓친 이름은 모델이 단계를 일 이름으로 짓는지(turnPlan)에 기댄다. 프로젝트마다 마이닝에서 빼는 선택은 없다.
- 이름 읽기는 모델의 판단이라 틀릴 수 있다. 일의 낱말을 이름으로 읽으면(0.5 이상) 그 낱말이 든 단계가 빠지고, 이름을 일의 낱말로 읽으면 그 이름이 든 단계가 남는다. 모델이 읽지 못하는 동안에는 제목 · 파일 이름의 낱말이 모두 가려지고, 단계 이름을 읽지 못한 턴은 60초 뒤 한 번 더 할 뿐 그 뒤로는 남지 않는다. 말로 보내기는 읽지 못하면 보내지 않는다. 모델이 적은 이름(`name`)이 낱말 안에 있으면 그 꼴만 가리므로, 모델이 이름을 짧게 적으면(「가람컨설팅」 대신 「가람」) 더 넓게 가려지고 길게 적을 수는 없다(낱말 안에 있어야 한다).
- 이름이 든 단계는 통째로 빠진다. 고객 이름을 단계 이름에 넣는 턴은 지도에 남지 않는다. 마지막 음절을 뺀 꼴(「가람컨설」)로도 견주므로, 그 꼴로 시작하는 다른 낱말이 든 단계도 빠질 수 있다.
- 잠금 하나는 쓰는 동안 잠금 연결 하나를 잡는다. 잠금 연결은 서버마다 4개라, 동시에 쓰는 건이 그보다 많으면 기다린다(15초 넘으면 503 — 기록은 한 번 더, 보내기는 카드에서 다시). 보내기의 잠금은 그래프 쓰기가 끝날 때까지 잡는다.
- 그래프는 트랜잭션 밖이다. 그래서 고친 기록 · 장부를 먼저 쓰고 그래프를 맨 나중에 쓴다. 그래프 쓰기가 실패하면 트랜잭션째 되돌린다. 그래프를 쓴 뒤 없어진 단계 목록을 장부에 더하거나 commit 하다 실패하면, 그래프의 제안은 남고 장부에는 없다(한도에 세지지 않는다). 다시 보내면 같은 키의 제안을 새로 쓴다.
- 메일 마이닝이 저장한 추천의 `case_count` 는 마이너가 센 그대로(프로젝트의 건 포함)이고, `/discover` 에 준 건은 메일 건뿐이라 둘이 다를 수 있다. 마이너의 패턴을 고치지 않는 판단(D7)과 같은 까닭으로 그대로 둔다(위임 판단).
- 기록의 두 번째 시도는 서버 메모리의 타이머다. 그 사이 서버가 내려가면 그 턴은 남지 않는다.
- 단계의 시각은 턴의 구간을 나눈 근사값이다. 단계별 대기 시간은 실제 값이 아니고, 턴 사이의 시간만 실제 값이다.
- 「채택 전엔 움직이지 않음」은 띠(`band project`)로 가린다. 관리자가 띠를 바꾸는 길은 없다. 채택 뒤 다시 제안으로 내리면 다시 움직이지 않는데, 관리자는 그것을 화면에서 따로 알 수 없다.
- 표가 `project` 를 받지 않는 지금은 Process GPT 쪽에서 프로젝트 단계가 보통의 위임 행으로 보인다. 그쪽 셈에 섞이는 것은 단계 이름뿐이다.
- 지도 숫자(출처 수 · 건 수)는 다음 셈에서 바뀐다. 프로젝트 하나뿐이면 흐름이 찾아지지 않으므로, 바로 보려면 말로 보내기를 써야 한다.
- 개발 기기에는 Ontological이 없다. 그래서 그래프 쪽은 메모리 대역(`fakeGraph`, 유효 시각 읽기)으로만 확인했다. 실제 라우터 모델의 도구 선택도 배포 뒤에 확인한다.

## 결과

- 구현: `feat/project-projmining`(main #208 위). 독립 검토를 두 번, 확인 검토를 한 번, 다시 확인한 검토를 한 번, 마지막 확인을 한 번 받고 모두 반영했다(`case_count` 하나는 위임 판단).
- 시험: 단위 MN-U-01…38(38/38). 통합 MN-I-01…15(15/15, 개발 DB · 그래프 대역 · 가짜 모델). 통합에서 본 것: 모델이 이름에 「가람컨설팅」을 넣으면 거절, 두 프로젝트에서 동시에 보내기, 주인의 근거, 답의 차례 · 같은 답 두 번, 일 이름이 없는 회사의 「견적 대응」, 모델이 읽지 못할 때 쓰지 않고 다시(503), 서버 풀이 바쁜 동안 25곳 동시 기록이 20초 안에 끝남, 메일 마이닝의 자리 글 「고객」이 있는 회사에서 「고객」이 든 단계가 남고 「고객 문의 처리」가 보내짐(MN-I-13), 장부가 실패하면 그래프에 아무것도 없음 · 잠금을 기다린 뒤의 그래프 시각 · 다시 보내기가 내린 단계가 id 로 찾은 장부 줄에(MN-I-14), 제목을 읽지 못하면 단계마다 제목 낱말이 있어도 쓰지 않고 503 · 보내기는 「확인하지 못해」 · 읽기가 돌아오면 두 단계가 남음(MN-I-15).
- 다시 확인한 검토에서 고친 것의 시험: 자리 글 MN-U-30 · MN-I-13, 낱말 안의 이름(「에서」 · 「에게」 · 「으로」 · 「까지」 · 「부터」 · 「과의」 · 「Acme사」) MN-U-31, NFD 파일 이름 MN-U-32, 프롬프트 파일 MN-U-33, 단계 · 요청 · 말 · 계획의 글 읽기 MN-U-34 · MN-I-11 · MN-I-13, 그래프를 맨 나중에 · `clock_timestamp` MN-I-14.
- 마지막 확인에서 고친 것의 시험: 제목 · 파일 이름을 읽지 못한 때 MN-U-35 · MN-I-15, 장부 줄의 id MN-U-36 · MN-I-14, 재료에 들 줄만 읽기 MN-U-37, 작은 기억 · 자리 글 상수 MN-U-38. 메일이 저절로 시작할 때 409 건너뛰기는 `mailFlow.integration`(13/13)에서 본다. 화면 F-PJM-01 · 02(2/2, PC · 휴대폰 390).
- 이름 읽기 프롬프트는 실제 모델(로컬 `.env` 의 fast 모델)로 한 번 돌렸다. 제목 「가람컨설팅의 계약 갱신」과 그 파일 이름에서 「가람컨설팅의」 · 「가람컨설팅」은 0.95, 「계약」 · 「갱신」 · 「견적서」 · 「v2」는 0.05였다. 「견적 대응」은 두 낱말 모두 0.01이었다. 「온새미로 베이커리 신메뉴 런칭 Kim 팀장 미팅」에서 「온새미로」 · 「kim」은 0.95, 「베이커리」는 0.1, 나머지는 0.05였다.
- 새 프롬프트(조각 번호 · `name`)로 한 번 더 돌렸다. 「가람컨설팅에서」 · 「가람컨설팅에게」 · 「가람컨설팅으로」는 0.95 · 이름 「가람컨설팅」, 「Acme사」는 0.95 · 「Acme」, 「받은」 · 「rfp」 · 「대응」 · 「견적」 · 「견적서」 · 「v2」는 0이었다. 단계 글 「고객 요구사항 정리」 · 「고객에게 회신」 · 「고객 문의 처리」 · 「견적서 작성」은 0, 「가람컨설팅 담당자 확인」은 1 · 「가람컨설팅」, 「온새미로 베이커리 납품 일정 확인」은 1 · 「온새미로 베이커리」였다. 요청 「가람컨설팅에 보낼 견적서를 만드는 일」은 0.95 · 「가람컨설팅」, 「이 프로젝트를 지도로 보내 줘」는 0이었다. 한 번에 1.3~2.4초.
- 회귀(파일 전체, 다시 확인한 검토 뒤 · 마지막 확인 뒤에도 같음): `ontology-*` 37개 파일(330개 중 329개 통과), `mining-*` 5개 파일(61/61), mailFlow.integration 13 · agentTurn.integration 11 · chatProcessMap 4 · turnPlan 23 · agentTools 18 · i18n-dictionary 3 — 아래 둘 말고 모두 통과. 화면 F-PJM-01 · 02 와 vite 빌드도 통과.
- 이 변경 전에도 실패하던 것이 둘 있다(main bb50c327 의 사본에서도 같은 자리에서 실패한다).
  - `ontology-evidence` 의 메일 제목 시험 하나: ax-demo 자료에 그 일의 메일이 없다.
  - `process-run-fixes` 의 에이전트 연결 시험 하나: 시험의 가짜 응답에 `text` 가 없다.
- `mining/service.js` 가 비율 · 기다리기 · `/discover` 에서 프로젝트 건을 빼는 것은 코드 읽기로 확인했다.
- 스펙 · 카탈로그: `handover-recording` · `mining-suggestion` 의 요건과 시나리오, `e2e/README.md` §120, 증거 사진 `openspec/specs/mining-suggestion/e2e/results/pjm0*.png`.
- 운영에서 확인할 것:
  - 실제 라우터 모델이 「이 프로젝트 내용을 프로세스 지도로 보내」에 `send_to_process_map` 을 고르는가.
  - 실제 Ontological에 제안 프로세스가 생기고, 지도에 「새로 발견」이 보이는가.
  - 동료의 메일에 그 프로세스의 시작 카드가 나오지 않는가.
  - 실제 프로젝트의 단계 이름에 고객 · 사람 이름이 남지 않는가. 일의 낱말이 든 단계가 지나치게 빠지지 않는가.
  - 잠금 연결(서버마다 4개)이 운영 DB의 연결 한도 안에 드는가.
